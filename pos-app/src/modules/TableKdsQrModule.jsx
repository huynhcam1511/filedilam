import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Combine,
  Flame,
  History,
  Minus,
  Plus,
  Printer,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Split,
  Users,
  Utensils,
  Wine,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import {
  buildKitchenTicketPayload,
  mergeOrderTables,
  resolveItemStation,
  sanitizeKitchenTicketPayload,
  splitOrderTableItems,
} from '../services/kitchenTickets';
import { computeEffectiveProductAvailability } from '../services/fnbHelpers';
import { getServiceSpotLabels } from '../services/industryPresets';
import { generateRecordId } from '../services/posStore';
import { buildQrSvgDataUrl } from '../services/qrSvg';
import { getTodayKey } from '../services/quota';
import { isSoftDeletedRecord } from '../services/setupProgress';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + ' đ';

const DEFAULT_TABLE_SLOTS = [
  { id: 'TBL-01', name: 'Bàn 01', zone: 'Tầng 1', seats: 4 },
  { id: 'TBL-02', name: 'Bàn 02', zone: 'Tầng 1', seats: 4 },
  { id: 'TBL-03', name: 'Bàn 03', zone: 'Tầng 1', seats: 4 },
  { id: 'TBL-04', name: 'Bàn 04', zone: 'Tầng 1', seats: 6 },
  { id: 'TBL-05', name: 'Bàn 05', zone: 'Tầng 2', seats: 4 },
  { id: 'TBL-06', name: 'Bàn 06', zone: 'Tầng 2', seats: 6 },
  { id: 'TBL-07', name: 'Bàn 07', zone: 'Tầng 2', seats: 8 },
  { id: 'TBL-08', name: 'Bàn 08', zone: 'Sân vườn', seats: 4 },
  { id: 'TBL-09', name: 'Bàn 09', zone: 'Sân vườn', seats: 6 },
  { id: 'TBL-10', name: 'VIP 01', zone: 'Phòng VIP', seats: 12 },
];

export const FNB_SIZE_OPTIONS = [
  { id: 'M', label: 'Size M', priceDelta: 0 },
  { id: 'L', label: 'Size L', priceDelta: 6000 },
  { id: 'XL', label: 'Size XL', priceDelta: 10000 },
];

export const FNB_SUGAR_OPTIONS = ['100%', '70%', '50%', '30%', '0%'];

export const FNB_ICE_OPTIONS = ['Đá chung', 'Ít đá', 'Đá riêng', 'Nóng'];

export const FNB_TOPPING_OPTIONS = [
  { id: 'top_boba', name: 'Trân châu đen', price: 5000 },
  { id: 'top_white_boba', name: 'Trân châu trắng', price: 5000 },
  { id: 'top_cheese', name: 'Kem cheese', price: 10000 },
  { id: 'top_jelly', name: 'Thạch dừa', price: 5000 },
  { id: 'top_pudding', name: 'Pudding trứng', price: 7000 },
];

export const KITCHEN_STATIONS_4 = [
  { id: 'all', label: 'Tất cả trạm', shortLabel: 'Tất cả' },
  { id: 'hot_kitchen', label: 'Bếp Nóng', shortLabel: 'Bếp Nóng' },
  { id: 'grill_hotpot', label: 'Bếp Nướng / Lẩu', shortLabel: 'Nướng / Lẩu' },
  { id: 'bar_drinks', label: 'Quầy Bar / Bia', shortLabel: 'Quầy Bar' },
  { id: 'dessert', label: 'Trạm Tráng miệng', shortLabel: 'Tráng miệng' },
];

const GRILL_HOTPOT_KEYWORDS = [
  'lẩu',
  'lau ',
  'nướng',
  'nuong',
  'bbq',
  'ba chỉ',
  'sườn nướng',
  'hải sản',
  'bò nhúng',
  'thịt nướng',
  'bạch tuộc',
];

const DESSERT_KEYWORDS = [
  'kem ',
  'chè',
  'che ',
  'tàu hũ',
  'flan',
  'tiramisu',
  'tráng miệng',
  'bánh ngọt',
  'panna cotta',
  'bingsu',
  'trái cây dĩa',
];

export function resolveDetailedKitchenStation(item = {}) {
  const explicit = String(item?.kitchenStation || item?.station || '').trim().toLowerCase();
  if (['hot_kitchen', 'grill_hotpot', 'bar_drinks', 'dessert'].includes(explicit)) {
    return explicit;
  }
  const haystack = `${item?.category || ''} ${item?.name || ''}`.toLowerCase();
  if (DESSERT_KEYWORDS.some((kw) => haystack.includes(kw))) return 'dessert';
  if (GRILL_HOTPOT_KEYWORDS.some((kw) => haystack.includes(kw))) return 'grill_hotpot';
  if (resolveItemStation(item) === 'bar') return 'bar_drinks';
  return 'hot_kitchen';
}

export function splitTicketByStations(ticket = {}) {
  const items = Array.isArray(ticket?.items) ? ticket.items : [];
  const buckets = {
    hot_kitchen: [],
    grill_hotpot: [],
    bar_drinks: [],
    dessert: [],
  };
  items.forEach((it) => {
    const st = resolveDetailedKitchenStation(it);
    if (!buckets[st]) buckets.hot_kitchen.push(it);
    else buckets[st].push(it);
  });
  return KITCHEN_STATIONS_4.filter((s) => s.id !== 'all' && buckets[s.id].length > 0).map((s) => ({
    stationId: s.id,
    stationLabel: s.label,
    items: buckets[s.id],
    ticket: {
      ...ticket,
      station: s.id === 'bar_drinks' ? 'bar' : 'kitchen',
      stationDetailed: s.id,
      stationLabel: s.label,
      items: buckets[s.id],
    },
  }));
}

export function buildCupStickerData(item = {}, index = 1, totalCount = 1, orderTime = '') {
  const mods = item?.fnbModifiers || {};
  const size = mods.size || item?.size || 'M';
  const sugar = mods.sugar || '100%';
  const ice = mods.ice || 'Đá chung';
  const toppings = Array.isArray(mods.toppings)
    ? mods.toppings.filter((t) => Number(t?.qty) > 0).map((t) => (t.qty > 1 ? `${t.name} x${t.qty}` : t.name))
    : [];
  const now = new Date();
  const timeStr =
    orderTime ||
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return {
    title: String(item?.baseName || item?.displayName || item?.name || 'Món đồ uống').trim(),
    size,
    sugar,
    ice,
    sugarIceLine: `Đường ${sugar} • ${ice}`,
    toppingsText: toppings.join(', '),
    cupIndexLabel: `Ly ${index}/${Math.max(1, totalCount)}`,
    timeStr,
    tableName: String(item?.tableName || 'Mang về').trim(),
    note: String(item?.note || mods.note || '').trim(),
  };
}

function formatHmFromMs(ms) {
  const ts = Number(ms) || 0;
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function FnbModifierDrawer({
  open = false,
  onClose,
  product = null,
  initialModifier = null,
  tableName = 'Tại quầy',
  onConfirm,
}) {
  const sizeOptions = useMemo(() => {
    const rawSizes = Array.isArray(product?.sizes) && product.sizes.length > 0 ? product.sizes : FNB_SIZE_OPTIONS;
    return rawSizes.map((s) =>
      typeof s === 'string'
        ? { id: s, label: s, priceDelta: 0 }
        : { id: s.id || s.label, label: s.label || s.id, priceDelta: Number(s.priceDelta) || 0 }
    );
  }, [product]);

  const toppingCatalog = useMemo(() => {
    if (Array.isArray(product?.toppings) && product.toppings.length > 0) return product.toppings;
    return FNB_TOPPING_OPTIONS;
  }, [product]);

  const [sizeId, setSizeId] = useState('M');
  const [sugar, setSugar] = useState('70%');
  const [ice, setIce] = useState('Đá chung');
  const [toppingQtys, setToppingQtys] = useState({});
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setSizeId(initialModifier?.size || sizeOptions[0]?.id || 'M');
    setSugar(initialModifier?.sugar || '70%');
    setIce(initialModifier?.ice || 'Đá chung');
    const nextTop = {};
    (initialModifier?.toppings || []).forEach((t) => {
      if (t?.id && Number(t.qty) > 0) nextTop[t.id] = Number(t.qty);
    });
    setToppingQtys(nextTop);
    setQty(Math.max(1, Number(initialModifier?.qty) || 1));
    setNote(initialModifier?.note || '');
  }, [open, product?.id, initialModifier, sizeOptions]);

  const selectedSizeObj = sizeOptions.find((s) => s.id === sizeId) || sizeOptions[0] || { id: 'M', label: 'Size M', priceDelta: 0 };

  const selectedToppings = useMemo(
    () =>
      toppingCatalog
        .map((t) => ({ ...t, qty: Math.max(0, Number(toppingQtys[t.id]) || 0) }))
        .filter((t) => t.qty > 0),
    [toppingCatalog, toppingQtys]
  );

  const unitPrice = useMemo(() => {
    const base = Math.max(0, Number(product?.price) || 0);
    const sizeExtra = Number(selectedSizeObj?.priceDelta) || 0;
    const topExtra = selectedToppings.reduce((s, t) => s + (Number(t.price) || 0) * t.qty, 0);
    return base + sizeExtra + topExtra;
  }, [product?.price, selectedSizeObj, selectedToppings]);

  const stickerPreview = useMemo(
    () =>
      buildCupStickerData(
        {
          baseName: product?.displayName || product?.name || 'Đồ uống',
          tableName,
          note,
          fnbModifiers: {
            size: selectedSizeObj?.id || 'M',
            sugar,
            ice,
            toppings: selectedToppings,
            note,
          },
        },
        1,
        qty
      ),
    [product, tableName, note, selectedSizeObj, sugar, ice, selectedToppings, qty]
  );

  const handleSubmit = (e) => {
    e?.preventDefault?.();
    if (!product) return;
    const topSummary = selectedToppings
      .map((t) => (t.qty > 1 ? `${t.name} x${t.qty}` : t.name))
      .join(', ');
    const optionParts = [`Đường ${sugar}`, ice, ...(topSummary ? [topSummary] : [])];
    const cleanName = product.displayName || product.name || 'Món';
    const fullName = `${cleanName} (${selectedSizeObj.id}, ${optionParts.join(', ')})`;
    const cartKey = `${product.id}::${selectedSizeObj.id}::${sugar}::${ice}::${selectedToppings
      .map((t) => `${t.id}x${t.qty}`)
      .join('+')}::${note.trim()}`;

    onConfirm?.({
      ...product,
      cartKey,
      baseName: cleanName,
      name: fullName,
      variantName: selectedSizeObj.id,
      optionSummary: optionParts.join(' • '),
      price: unitPrice,
      qty,
      note: note.trim(),
      fnbModifiers: {
        size: selectedSizeObj.id,
        sizeDelta: selectedSizeObj.priceDelta,
        sugar,
        ice,
        toppings: selectedToppings,
        note: note.trim(),
      },
      cupSticker: stickerPreview,
    });
    onClose?.();
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title={product?.displayName || product?.name || 'Tùy chọn pha chế'}
      subtitle={`Giá gốc ${formatVnd(product?.price || 0)} • Chọn nhanh Size, Đường, Đá, Topping`}
      widthClass="max-w-lg"
      onSubmit={handleSubmit}
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-7 text-center text-xs font-bold tabular-nums text-slate-900">{qty}</span>
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold tabular-nums"
            >
              Thêm {formatVnd(unitPrice * qty)}
            </button>
          </div>
        </div>
      }
    >
      {/* 1. Size */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-slate-700">1. Kích cỡ (Size)</p>
        <div className="grid grid-cols-3 gap-2">
          {sizeOptions.map((sz) => {
            const active = sz.id === selectedSizeObj?.id;
            return (
              <button
                key={sz.id}
                type="button"
                onClick={() => setSizeId(sz.id)}
                className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition ${
                  active
                    ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{sz.label}</span>
                <span className="text-[11px] tabular-nums">
                  {sz.priceDelta > 0 ? `+${Math.round(sz.priceDelta / 1000)}k` : '0đ'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Sugar */}
      <div className="space-y-1.5 border-t border-slate-100 pt-3">
        <p className="text-[11px] font-semibold text-slate-700">2. Mức đường</p>
        <div className="grid grid-cols-5 gap-1.5">
          {FNB_SUGAR_OPTIONS.map((sg) => {
            const active = sugar === sg;
            return (
              <button
                key={sg}
                type="button"
                onClick={() => setSugar(sg)}
                className={`h-8 rounded-md border text-xs font-medium tabular-nums transition ${
                  active
                    ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {sg}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Ice */}
      <div className="space-y-1.5 border-t border-slate-100 pt-3">
        <p className="text-[11px] font-semibold text-slate-700">3. Mức đá</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {FNB_ICE_OPTIONS.map((ic) => {
            const active = ice === ic;
            return (
              <button
                key={ic}
                type="button"
                onClick={() => setIce(ic)}
                className={`h-8 px-2 rounded-md border text-xs font-medium transition ${
                  active
                    ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {ic}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Toppings */}
      <div className="space-y-1.5 border-t border-slate-100 pt-3">
        <p className="text-[11px] font-semibold text-slate-700">4. Topping thêm</p>
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
          {toppingCatalog.map((t) => {
            const tQty = Math.max(0, Number(toppingQtys[t.id]) || 0);
            return (
              <div key={t.id} className="px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-800 truncate">{t.name}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">+{formatVnd(t.price)}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setToppingQtys((prev) => ({
                        ...prev,
                        [t.id]: Math.max(0, (Number(prev[t.id]) || 0) - 1),
                      }))
                    }
                    className="w-7 h-7 rounded border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center text-xs font-semibold tabular-nums text-slate-900">
                    {tQty}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setToppingQtys((prev) => ({
                        ...prev,
                        [t.id]: Math.min(5, (Number(prev[t.id]) || 0) + 1),
                      }))
                    }
                    className="w-7 h-7 rounded border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Note */}
      <div className="space-y-1 border-t border-slate-100 pt-3">
        <label className="text-[11px] font-semibold text-slate-700 block">Ghi chú Barista</label>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="VD: Ít bọt sữa, mang về túi 2 ngăn..."
          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
        />
      </div>

      {/* Cup Sticker 35x25mm Preview */}
      <div className="border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1">
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            Xem trước tem dán ly (35×25mm)
          </span>
          <span className="text-[11px] text-slate-500">{stickerPreview.cupIndexLabel}</span>
        </div>
        <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1.5 text-xs space-y-0.5 bg-white">
          <div className="flex items-center justify-between font-bold text-slate-900">
            <span className="truncate">
              {stickerPreview.title} ({stickerPreview.size})
            </span>
            <span className="text-[11px] font-medium text-slate-500 shrink-0 ml-2">
              {stickerPreview.timeStr}
            </span>
          </div>
          <p className="text-[11px] text-slate-700">{stickerPreview.sugarIceLine}</p>
          {stickerPreview.toppingsText && (
            <p className="text-[11px] text-slate-700 truncate">+ {stickerPreview.toppingsText}</p>
          )}
          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
            <span>{stickerPreview.tableName}</span>
            <span>{stickerPreview.note || stickerPreview.cupIndexLabel}</span>
          </div>
        </div>
      </div>
    </SideDrawer>
  );
}

export function RestaurantPosExtras({
  value = {},
  onChange,
  grandTotal = 0,
  onSplitBillEvenly,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [splitPeople, setSplitPeople] = useState(Number(value?.splitPeople) || 2);

  const cfg = useMemo(
    () => ({
      buffetAdults: Math.max(0, Number(value?.buffetAdults) || 0),
      buffetChildren: Math.max(0, Number(value?.buffetChildren) || 0),
      buffetDurationMins: Math.max(30, Number(value?.buffetDurationMins) || 90),
      buffetStartedAtMs: Number(value?.buffetStartedAtMs) || 0,
      serviceChargePct: Math.max(0, Number(value?.serviceChargePct) || 0),
      vatPct: Math.max(0, Number(value?.vatPct) || 0),
      vipSurcharge: Math.max(0, Number(value?.vipSurcharge) || 0),
      taxCode: String(value?.taxCode || ''),
      companyName: String(value?.companyName || ''),
      vatEmail: String(value?.vatEmail || ''),
      splitPeople: Math.max(1, Number(value?.splitPeople) || 2),
    }),
    [value]
  );

  const remainingBuffetMins = useMemo(() => {
    if (!cfg.buffetStartedAtMs) return null;
    const endMs = cfg.buffetStartedAtMs + cfg.buffetDurationMins * 60000;
    return Math.round((endMs - Date.now()) / 60000);
  }, [cfg.buffetStartedAtMs, cfg.buffetDurationMins]);

  const perPersonAmount = useMemo(() => {
    const count = Math.max(1, Number(splitPeople) || 1);
    return Math.ceil((Math.max(0, Number(grandTotal) || 0)) / count);
  }, [grandTotal, splitPeople]);

  const hasExtrasActive =
    cfg.buffetAdults > 0 ||
    cfg.serviceChargePct > 0 ||
    cfg.vatPct > 0 ||
    cfg.vipSurcharge > 0 ||
    Boolean(cfg.taxCode);

  const updateCfg = (patch) => {
    onChange?.({ ...cfg, ...patch });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
          hasExtrasActive
            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        <Utensils className="w-3.5 h-3.5 shrink-0" />
        <span>Buffet / VAT / Chia bill</span>
        {remainingBuffetMins !== null && (
          <span
            className={`text-[11px] font-bold tabular-nums ${
              remainingBuffetMins <= 15 ? 'text-rose-600' : 'text-amber-700'
            }`}
          >
            ({remainingBuffetMins}p)
          </span>
        )}
      </button>

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Nghiệp vụ Nhà hàng, Buffet & VAT"
        subtitle="Thiết lập vé Buffet, phí phục vụ VIP, xuất HĐĐT và chia bill nhóm"
        widthClass="max-w-lg"
        footer={
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
          >
            Áp dụng vào đơn
          </button>
        }
      >
        {/* Buffet Headcount + Timer */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-900">1. Vé Buffet & Đồng hồ bàn</p>
            {cfg.buffetStartedAtMs ? (
              <button
                type="button"
                onClick={() => updateCfg({ buffetStartedAtMs: 0 })}
                className="text-[11px] font-medium text-rose-600 hover:underline"
              >
                Dừng đồng hồ
              </button>
            ) : (
              <button
                type="button"
                onClick={() => updateCfg({ buffetStartedAtMs: Date.now() })}
                className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
              >
                Bắt đầu tính giờ Buffet
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Vé Người lớn</label>
              <input
                type="number"
                min="0"
                value={cfg.buffetAdults}
                onChange={(e) => updateCfg({ buffetAdults: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Vé Trẻ em</label>
              <input
                type="number"
                min="0"
                value={cfg.buffetChildren}
                onChange={(e) => updateCfg({ buffetChildren: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Giới hạn (phút)</label>
              <SaasSelect
                size="md"
                value={String(cfg.buffetDurationMins)}
                onChange={(v) => updateCfg({ buffetDurationMins: Number(v) || 90 })}
                options={[
                  { value: '60', label: '60 phút' },
                  { value: '90', label: '90 phút' },
                  { value: '120', label: '120 phút' },
                ]}
              />
            </div>
          </div>
          {remainingBuffetMins !== null && (
            <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-700">
              Thời gian Buffet còn lại:{' '}
              <span className={`font-bold tabular-nums ${remainingBuffetMins <= 15 ? 'text-rose-600' : 'text-slate-900'}`}>
                {remainingBuffetMins} phút
              </span>{' '}
              {remainingBuffetMins <= 15 ? '(Sắp hết giờ - nhắc khách gọi lượt cuối)' : ''}
            </div>
          )}
        </div>

        {/* Service Charge, VIP & VAT */}
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-900">2. Phí phục vụ, Phòng VIP & VAT</p>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Phí phục vụ (%)</label>
              <SaasSelect
                size="md"
                value={String(cfg.serviceChargePct)}
                onChange={(v) => updateCfg({ serviceChargePct: Number(v) || 0 })}
                options={[
                  { value: '0', label: '0%' },
                  { value: '5', label: '5%' },
                  { value: '10', label: '10%' },
                ]}
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Thuế VAT (%)</label>
              <SaasSelect
                size="md"
                value={String(cfg.vatPct)}
                onChange={(v) => updateCfg({ vatPct: Number(v) || 0 })}
                options={[
                  { value: '0', label: 'Không VAT' },
                  { value: '8', label: 'VAT 8%' },
                  { value: '10', label: 'VAT 10%' },
                ]}
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Phụ thu VIP (đ)</label>
              <input
                type="number"
                min="0"
                step="10000"
                value={cfg.vipSurcharge}
                onChange={(e) => updateCfg({ vipSurcharge: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Mã số thuế (MST)</label>
              <input
                type="text"
                value={cfg.taxCode}
                onChange={(e) => updateCfg({ taxCode: e.target.value })}
                placeholder="VD: 0312345678"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-600 block mb-1">Email nhận HĐĐT</label>
              <input
                type="email"
                value={cfg.vatEmail}
                onChange={(e) => updateCfg({ vatEmail: e.target.value })}
                placeholder="ketoan@congty.vn"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] text-slate-600 block mb-1">Tên công ty xuất hóa đơn</label>
              <input
                type="text"
                value={cfg.companyName}
                onChange={(e) => updateCfg({ companyName: e.target.value })}
                placeholder="VD: Công ty TNHH Thương Mại..."
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
          </div>
        </div>

        {/* Chia đều bill */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-900">3. Chia đều bill cho nhóm</p>
          <div className="flex items-center gap-2">
            <div className="w-28">
              <label className="text-[11px] text-slate-600 block mb-1">Số người chia</label>
              <input
                type="number"
                min="2"
                max="50"
                value={splitPeople}
                onChange={(e) => {
                  const n = Math.max(2, Number(e.target.value) || 2);
                  setSplitPeople(n);
                  updateCfg({ splitPeople: n });
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div className="flex-1 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Mỗi người đóng:</span>
                <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
                  {formatVnd(perPersonAmount)} / người
                </span>
              </div>
            </div>
            {typeof onSplitBillEvenly === 'function' && (
              <button
                type="button"
                onClick={() => onSplitBillEvenly(splitPeople, perPersonAmount)}
                className="mt-4 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
              >
                In phiếu chia
              </button>
            )}
          </div>
        </div>
      </SideDrawer>
    </>
  );
}

export default function TableMapPage({
  workspace = null,
  preset = null,
  products = [],
  orders = [],
  bookings = [],
  kitchenTickets = [],
  heldInvoices = [],
  activeInvoiceId = '',
  shopBrand = null,
  embeddedInPos = false,
  renderMenuSlot = null,
  onSelectTableOrder,
  onOpenTableInPos,
  onTransferTable,
  onMergeTables,
  onSplitTableItems,
  onConvertBookingToTable,
  onSubmitQrSelfOrder,
  onSaveSubdoc,
  onUpdateWorkspace,
  onPrintCupStickers,
  onPrintKitchenTicket,
  onReprintCupStickers,
  onReprintBarTicket,
  onToast,
  onLogAudit,
}) {
  const [subTab, setSubTab] = useState('map'); // 'map' | 'menu' | 'qr' | 'log' | 'oos'
  const spotLabels = useMemo(() => getServiceSpotLabels(preset), [preset]);
  const hasMenuSlot = typeof renderMenuSlot === 'function';
  const spotNounLower = spotLabels.spotNoun.toLowerCase();
  const [query, setQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Local fallback table sessions when mounted standalone without PosPage heldInvoices
  const [localTableCarts, setLocalTableCarts] = useState({});
  const [partyHolds, setPartyHolds] = useState(() =>
    Array.isArray(workspace?.partyHolds) ? workspace.partyHolds : []
  );

  // Action drawers
  const [selectedTable, setSelectedTable] = useState(null);
  const [transferDrawer, setTransferDrawer] = useState(null);
  const [transferTargetName, setTransferTargetName] = useState('');
  const [mergeDrawer, setMergeDrawer] = useState(false);
  const [mergeSelectedIds, setMergeSelectedIds] = useState([]);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [splitDrawer, setSplitDrawer] = useState(null);
  const [splitMap, setSplitMap] = useState({});
  const [partyDrawerOpen, setPartyDrawerOpen] = useState(false);
  const [partyForm, setPartyForm] = useState({
    partyName: '',
    customerPhone: '',
    tableNames: [],
    guestCount: 12,
    depositAmount: 500000,
    buffetMinutes: 90,
    note: '',
  });
  const [confirmReleaseParty, setConfirmReleaseParty] = useState(null);

  // QR Menu Self-Order state
  const [qrTableName, setQrTableName] = useState('Bàn 01');
  const [qrCategoryFilter, setQrCategoryFilter] = useState('ALL');
  const [qrCart, setQrCart] = useState([]);
  const [qrGuestName, setQrGuestName] = useState('');
  const [qrOrderNote, setQrOrderNote] = useState('');
  const [modifierProduct, setModifierProduct] = useState(null);
  const [busyProductId, setBusyProductId] = useState('');

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (Array.isArray(workspace?.partyHolds)) {
      setPartyHolds(workspace.partyHolds);
    }
  }, [workspace?.partyHolds]);

  const sellableProducts = useMemo(
    () =>
      (products || []).filter((p) => {
        if (!p || isSoftDeletedRecord(p)) return false;
        const idStr = String(p.id || '').toUpperCase();
        if (p.isMaterial || p.isSemiFinished || idStr.startsWith('MAT-') || idStr.startsWith('SEM-')) {
          return false;
        }
        return true;
      }),
    [products]
  );

  const tableSlots = useMemo(() => {
    let configured = [];
    if (Array.isArray(workspace?.tables) && workspace.tables.length > 0) {
      configured = workspace.tables;
    } else if (Array.isArray(workspace?.tableAreas) && workspace.tableAreas.length > 0) {
      workspace.tableAreas.forEach((area, aIdx) => {
        const areaName = String(area?.name || `Khu vực ${aIdx + 1}`).trim();
        (Array.isArray(area?.tables) ? area.tables : []).forEach((tName, tIdx) => {
          const cleanName = String(tName || '').trim();
          if (!cleanName) return;
          configured.push({
            id: `TBL-${aIdx + 1}-${tIdx + 1}`,
            name: cleanName,
            zone: areaName,
            seats: 4,
          });
        });
      });
    }
    if (configured.length === 0) {
      configured = DEFAULT_TABLE_SLOTS;
    }
    const byName = new Map();
    configured.forEach((t, idx) => {
      const name = String(t?.name || `${spotLabels.spotNoun} ${idx + 1}`).trim();
      byName.set(name.toLowerCase(), {
        id: t?.id || `TBL-${String(idx + 1).padStart(2, '0')}`,
        name,
        zone: String(t?.zone || 'Tầng 1').trim(),
        seats: Math.max(1, Number(t?.seats) || 4),
      });
    });

    (heldInvoices || []).forEach((inv, idx) => {
      const tName = String(inv?.tableName || '').trim();
      if (tName && !byName.has(tName.toLowerCase())) {
        byName.set(tName.toLowerCase(), {
          id: `TBL-DYN-${idx + 1}`,
          name: tName,
          zone: 'Khác',
          seats: 4,
        });
      }
    });

    return Array.from(byName.values());
  }, [workspace?.tables, heldInvoices]);

  const zoneOptions = useMemo(() => {
    const zones = Array.from(new Set(tableSlots.map((t) => t.zone))).filter(Boolean);
    return [{ value: 'ALL', label: 'Tất cả khu vực' }, ...zones.map((z) => ({ value: z, label: z }))];
  }, [tableSlots]);

  const activeTickets = useMemo(
    () => (kitchenTickets || []).filter((t) => t && !isSoftDeletedRecord(t) && t.status !== 'cancelled'),
    [kitchenTickets]
  );

  const todayIso = useMemo(() => getTodayKey(new Date(nowMs)), [nowMs]);

  const enrichedTables = useMemo(() => {
    return tableSlots.map((slot) => {
      const slotLow = slot.name.toLowerCase();
      const matchedInvoices = (heldInvoices || []).filter(
        (inv) => inv && String(inv.tableName || '').trim().toLowerCase() === slotLow
      );
      const primaryInvoice =
        matchedInvoices.find((inv) => Array.isArray(inv.cart) && inv.cart.length > 0) ||
        matchedInvoices[0] ||
        null;
      const localEntry = localTableCarts[slot.name] || null;
      const cartItems = primaryInvoice?.cart || localEntry?.cart || [];
      const tableTickets = activeTickets.filter(
        (t) => String(t.tableName || '').trim().toLowerCase() === slotLow && t.status !== 'served'
      );
      const party = partyHolds.find(
        (p) => p && p.status !== 'released' && Array.isArray(p.tableNames) && p.tableNames.some((n) => n.toLowerCase() === slotLow)
      );
      const bookingMatch = (bookings || []).find(
        (b) =>
          b &&
          !isSoftDeletedRecord(b) &&
          ['pending', 'confirmed'].includes(b.status) &&
          String(b.tableName || b.note || '').toLowerCase().includes(slotLow)
      );

      const subtotal = cartItems.reduce(
        (s, it) => s + Math.max(0, (Number(it.price) || 0) * (Number(it.qty) || 1) - (Number(it.itemDiscount) || 0)),
        0
      );
      const enteredAtMs =
        Number(primaryInvoice?.enteredAtMs) ||
        Number(primaryInvoice?.createdAtMs) ||
        Number(localEntry?.enteredAtMs) ||
        Number(tableTickets[0]?.createdAtMs) ||
        0;
      const buffetMins = Number(primaryInvoice?.restaurantExtras?.buffetDurationMins || localEntry?.buffetDurationMins || party?.buffetMinutes || 0);
      const buffetStartedAtMs = Number(primaryInvoice?.restaurantExtras?.buffetStartedAtMs || localEntry?.buffetStartedAtMs || 0);
      const buffetRemainingMins =
        buffetStartedAtMs > 0 && buffetMins > 0
          ? Math.round((buffetStartedAtMs + buffetMins * 60000 - nowMs) / 60000)
          : null;

      let status = 'empty';
      if (cartItems.length > 0 || tableTickets.length > 0) status = 'occupied';
      else if (party || bookingMatch) status = 'reserved';
      if (buffetRemainingMins !== null && status === 'occupied') status = 'buffet';

      return {
        ...slot,
        status,
        invoice: primaryInvoice,
        invoiceId: primaryInvoice?.id || localEntry?.id || '',
        cartItems,
        itemCount: cartItems.reduce((s, it) => s + (Number(it.qty) || 1), 0),
        subtotal,
        enteredAtMs,
        enteredTimeStr: formatHmFromMs(enteredAtMs),
        buffetRemainingMins,
        party,
        bookingMatch,
        roundCount: tableTickets.length,
        isActiveInPos: Boolean(primaryInvoice && primaryInvoice.id === activeInvoiceId),
      };
    });
  }, [tableSlots, heldInvoices, localTableCarts, activeTickets, partyHolds, bookings, nowMs, activeInvoiceId]);

  const kpis = useMemo(() => {
    const occupied = enrichedTables.filter((t) => t.status === 'occupied' || t.status === 'buffet').length;
    const empty = enrichedTables.filter((t) => t.status === 'empty').length;
    const reserved = enrichedTables.filter((t) => t.status === 'reserved').length;
    const buffetAlert = enrichedTables.filter(
      (t) => t.buffetRemainingMins !== null && t.buffetRemainingMins <= 15
    ).length;
    const oosCount = sellableProducts.filter((p) => {
      const eff = computeEffectiveProductAvailability(p, todayIso);
      return eff.isOutOfStock || eff.isOffOnline;
    }).length;
    return { occupied, empty, reserved, buffetAlert, oosCount };
  }, [enrichedTables, sellableProducts, todayIso]);

  const filteredTables = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedTables.filter((t) => {
      if (zoneFilter !== 'ALL' && t.zone !== zoneFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.zone.toLowerCase().includes(q) ||
        String(t.party?.partyName || '').toLowerCase().includes(q) ||
        t.cartItems.some((it) => String(it?.name || '').toLowerCase().includes(q))
      );
    });
  }, [enrichedTables, zoneFilter, statusFilter, query]);

  // Order Log entries from kitchenTickets
  const orderLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (kitchenTickets || [])
      .filter((t) => t && !isSoftDeletedRecord(t))
      .map((t, idx) => {
        const items = Array.isArray(t.items) ? t.items : [];
        const roundNumber =
          Number(items.find((it) => Number(it?.roundNumber) >= 1)?.roundNumber) || 1;
        const pagerNumber = String(
          items.find((it) => String(it?.pagerNumber || '').trim())?.pagerNumber || ''
        ).trim();
        const firstAddedAt = String(
          items.find((it) => String(it?.addedAtStr || '').trim())?.addedAtStr || ''
        ).trim();
        return {
          id: t.id || `LOG-${idx}`,
          tableName: t.tableName || 'Tại quầy',
          cashierName: t.cashierName || 'Thu ngân',
          sourceLabel:
            t.channel === 'QR Tự gọi'
              ? 'QR Tự gọi'
              : String(t.channel || '').trim() || 'Thu ngân POS',
          roundNumber,
          pagerNumber,
          timeStr: firstAddedAt || formatHmFromMs(t.createdAtMs) || 'Vừa gửi',
          createdAtMs: Number(t.createdAtMs) || 0,
          status: t.status || 'pending',
          items,
          rawTicket: t,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    if (!q) return list;
    return list.filter(
      (l) =>
        l.id.toLowerCase().includes(q) ||
        l.tableName.toLowerCase().includes(q) ||
        l.cashierName.toLowerCase().includes(q) ||
        l.items.some((it) => String(it?.name || '').toLowerCase().includes(q))
    );
  }, [kitchenTickets, query]);

  // QR Menu available products (hide out_of_stock & off_online & daily cap reached)
  const qrCategories = useMemo(() => {
    const cats = Array.from(new Set(sellableProducts.map((p) => p.category || 'Khác'))).filter(Boolean);
    return [{ value: 'ALL', label: 'Tất cả món' }, ...cats.map((c) => ({ value: c, label: c }))];
  }, [sellableProducts]);

  const qrVisibleProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sellableProducts.filter((p) => {
      const eff = computeEffectiveProductAvailability(p, todayIso);
      if (eff.isOutOfStock || eff.isOffOnline) return false;
      if (qrCategoryFilter !== 'ALL' && (p.category || 'Khác') !== qrCategoryFilter) return false;
      if (!q) return true;
      return String(p.displayName || p.name || '').toLowerCase().includes(q);
    });
  }, [sellableProducts, qrCategoryFilter, query, todayIso]);

  const qrUrlPayload = useMemo(() => {
    const code = workspace?.shopCode || workspace?.id || 'demo';
    return `https://filedilam.web.app/?s=${encodeURIComponent(code)}&table=${encodeURIComponent(qrTableName)}`;
  }, [workspace?.shopCode, workspace?.id, qrTableName]);

  const qrSvgDataUrl = useMemo(
    () => buildQrSvgDataUrl(qrUrlPayload, { size: 132, margin: 2 }),
    [qrUrlPayload]
  );

  const qrCartTotal = useMemo(
    () => qrCart.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0),
    [qrCart]
  );

  const handleOpenTable = (tbl) => {
    if (typeof onSelectTableOrder === 'function') {
      onSelectTableOrder({
        ...tbl,
        tableId: tbl.id,
        tableName: tbl.name,
        zone: tbl.zone,
        invoice: tbl.invoice || null,
        invoiceId: tbl.invoiceId || '',
        party: tbl.party || null,
      });
      if (embeddedInPos && hasMenuSlot) {
        setSubTab('menu');
      }
      return;
    }
    if (typeof onOpenTableInPos === 'function') {
      onOpenTableInPos(tbl.invoice || { tableName: tbl.name, party: tbl.party || null });
      return;
    }
    setSelectedTable(tbl);
  };

  const handleConfirmTransfer = () => {
    if (!transferDrawer || !transferTargetName) return;
    if (typeof onTransferTable === 'function' && transferDrawer.invoiceId) {
      onTransferTable(transferDrawer.invoiceId, transferTargetName);
    } else {
      setLocalTableCarts((prev) => {
        const next = { ...prev };
        const srcData = next[transferDrawer.name];
        if (srcData) {
          next[transferTargetName] = { ...srcData, tableName: transferTargetName };
          delete next[transferDrawer.name];
        }
        return next;
      });
    }
    onLogAudit?.('UPDATE', 'Sơ đồ bàn', `Chuyển ${transferDrawer.name} sang ${transferTargetName}`);
    onToast?.(`Đã chuyển ${transferDrawer.name} sang ${transferTargetName}.`, 'success');
    setTransferDrawer(null);
    setTransferTargetName('');
    setSelectedTable(null);
  };

  const handleConfirmMerge = () => {
    const sources = mergeSelectedIds.filter((id) => id && id !== mergeTargetId);
    if (!mergeTargetId || sources.length === 0) {
      onToast?.('Chọn ít nhất 1 bàn nguồn và 1 bàn đích để gộp.', 'info');
      return;
    }
    if (typeof onMergeTables === 'function') {
      onMergeTables(sources, mergeTargetId);
    } else {
      const res = mergeOrderTables(heldInvoices || [], sources, mergeTargetId);
      if (res.canMerge) {
        onToast?.(`Đã gộp ${sources.length} bàn vào ${res.mergedInvoice?.tableName || 'bàn đích'}.`, 'success');
      }
    }
    onLogAudit?.('UPDATE', 'Sơ đồ bàn', `Gộp ${sources.length} bàn vào bàn đích`);
    onToast?.('Đã gộp bàn thành công.', 'success');
    setMergeDrawer(false);
    setMergeSelectedIds([]);
  };

  const handleConfirmSplit = () => {
    if (!splitDrawer) return;
    const totalMoved = Object.values(splitMap).reduce((s, v) => s + (Number(v) || 0), 0);
    if (totalMoved <= 0) {
      onToast?.('Chọn ít nhất 1 món để tách sang đơn mới.', 'info');
      return;
    }
    if (typeof onSplitTableItems === 'function' && splitDrawer.invoiceId) {
      onSplitTableItems(splitDrawer.invoiceId, splitMap);
    } else if (splitDrawer.invoice) {
      splitOrderTableItems(splitDrawer.invoice, splitMap, 2);
    }
    onLogAudit?.('UPDATE', 'Sơ đồ bàn', `Tách ${totalMoved} món từ ${splitDrawer.name}`);
    onToast?.(`Đã tách ${totalMoved} món sang bàn mới.`, 'success');
    setSplitDrawer(null);
    setSplitMap({});
    setSelectedTable(null);
  };

  const handleSavePartyHold = async (e) => {
    e?.preventDefault?.();
    if (!partyForm.partyName.trim() || partyForm.tableNames.length === 0) {
      onToast?.('Vui lòng nhập tên tiệc và chọn ít nhất 1 bàn.', 'error');
      return;
    }
    const newParty = {
      id: generateRecordId('PTY'),
      partyName: partyForm.partyName.trim(),
      customerPhone: partyForm.customerPhone.trim(),
      tableNames: partyForm.tableNames,
      guestCount: Math.max(1, Number(partyForm.guestCount) || 1),
      depositAmount: Math.max(0, Number(partyForm.depositAmount) || 0),
      buffetMinutes: Math.max(0, Number(partyForm.buffetMinutes) || 0),
      note: partyForm.note.trim(),
      status: 'held',
      createdAtMs: Date.now(),
    };
    const nextHolds = [newParty, ...partyHolds];
    setPartyHolds(nextHolds);
    await onUpdateWorkspace?.({ partyHolds: nextHolds });
    onLogAudit?.(
      'CREATE',
      'Sơ đồ bàn',
      `Đặt tiệc ${newParty.partyName} (${newParty.tableNames.join(' + ')})`
    );
    onToast?.(`Đã giữ ${newParty.tableNames.length} bàn cho tiệc "${newParty.partyName}".`, 'success');
    setPartyDrawerOpen(false);
    setPartyForm({
      partyName: '',
      customerPhone: '',
      tableNames: [],
      guestCount: 12,
      depositAmount: 500000,
      buffetMinutes: 90,
      note: '',
    });
  };

  const handleSeatParty = async (party) => {
    if (!party) return;
    const targetTable = party.tableNames?.[0] || 'Bàn 01';
    if (typeof onConvertBookingToTable === 'function') {
      onConvertBookingToTable(
        {
          id: party.id,
          tableName: party.tableNames.join(' + '),
          customerName: party.partyName,
          customerPhone: party.customerPhone,
          depositAmount: party.depositAmount,
          note: `${party.tableNames.join(' + ')}${party.note ? ` • ${party.note}` : ''}`,
        },
        party.tableNames
      );
    } else {
      setLocalTableCarts((prev) => ({
        ...prev,
        [targetTable]: {
          id: party.id,
          tableName: party.tableNames.join(' + '),
          enteredAtMs: Date.now(),
          buffetDurationMins: party.buffetMinutes || 0,
          buffetStartedAtMs: party.buffetMinutes ? Date.now() : 0,
          cart: [],
        },
      }));
    }
    const nextHolds = partyHolds.map((p) => (p.id === party.id ? { ...p, status: 'seated' } : p));
    setPartyHolds(nextHolds);
    await onUpdateWorkspace?.({ partyHolds: nextHolds });
    onToast?.(`Đã chuyển tiệc "${party.partyName}" vào ${party.tableNames.join(' + ')}.`, 'success');
    setSelectedTable(null);
  };

  const handleReleaseParty = async () => {
    const target = confirmReleaseParty;
    setConfirmReleaseParty(null);
    if (!target) return;
    const nextHolds = partyHolds.filter((p) => p.id !== target.id);
    setPartyHolds(nextHolds);
    await onUpdateWorkspace?.({ partyHolds: nextHolds });
    onToast?.(`Đã hủy giữ bàn tiệc "${target.partyName}".`, 'success');
    setSelectedTable(null);
  };

  const handleSubmitQrOrder = async () => {
    if (qrCart.length === 0) {
      onToast?.('Chưa có món nào trong giỏ QR Menu.', 'info');
      return;
    }
    const nowTimeStr = formatHmFromMs(Date.now());
    const stampedItems = qrCart.map((it) => ({
      ...it,
      addedAtStr: it.addedAtStr || nowTimeStr,
    }));
    const payload = {
      tableName: qrTableName,
      guestName: qrGuestName.trim() || 'Khách QR tại bàn',
      note: qrOrderNote.trim(),
      channel: 'QR Tự gọi',
      items: stampedItems,
    };
    if (typeof onSubmitQrSelfOrder === 'function') {
      await onSubmitQrSelfOrder(payload);
    } else {
      const ktkPayload = sanitizeKitchenTicketPayload(
        buildKitchenTicketPayload({
          invoice: {
            id: `QR-${Date.now().toString().slice(-6)}`,
            tableName: qrTableName,
            channel: 'QR Tự gọi',
            cashierName: payload.guestName,
            orderNote: payload.note,
            cart: stampedItems,
          },
          tableName: qrTableName,
          channel: 'QR Tự gọi',
          cashierName: payload.guestName,
        })
      );
      await onSaveSubdoc?.('kitchen_tickets', ktkPayload);
      setLocalTableCarts((prev) => ({
        ...prev,
        [qrTableName]: {
          id: ktkPayload.invoiceId,
          tableName: qrTableName,
          enteredAtMs: prev[qrTableName]?.enteredAtMs || Date.now(),
          cart: [...(prev[qrTableName]?.cart || []), ...stampedItems],
        },
      }));
    }
    onLogAudit?.('CREATE', 'QR Menu', `${qrTableName} tự gọi ${qrCart.length} dòng món`);
    onToast?.(`Đã gửi đơn QR từ ${qrTableName} vào Bếp & Thu ngân.`, 'success');
    setQrCart([]);
    setQrOrderNote('');
  };

  const handleChangeProductAvailability = async (prod, nextState) => {
    if (!prod?.id || busyProductId) return;
    setBusyProductId(prod.id);
    try {
      const isOutOfStock = nextState === 'out_of_stock';
      await onSaveSubdoc?.('products', {
        ...prod,
        availabilityStatus: nextState,
        isOutOfStock,
        updatedAtMs: Date.now(),
      });
      onLogAudit?.('UPDATE', 'Báo hết món', `${prod.displayName || prod.name}: ${nextState}`);
      onToast?.(`Đã cập nhật "${prod.displayName || prod.name}".`, 'success');
    } finally {
      setBusyProductId('');
    }
  };

  const handleUpdateDailyCap = async (prod, nextCap) => {
    if (!prod?.id) return;
    const capVal = Math.max(0, Math.floor(Number(nextCap) || 0));
    await onSaveSubdoc?.('products', {
      ...prod,
      dailyCap: capVal,
      updatedAtMs: Date.now(),
    });
    onToast?.(
      capVal > 0
        ? `Đặt giới hạn ${capVal} phần/ngày cho ${prod.displayName || prod.name}.`
        : `Đã tắt giới hạn ngày cho ${prod.displayName || prod.name}.`,
      'success'
    );
  };

  const subTabs = useMemo(
    () => [
      { id: 'map', label: spotLabels.mapLabel },
      ...(hasMenuSlot ? [{ id: 'menu', label: 'Thực đơn' }] : []),
      { id: 'qr', label: 'QR Menu' },
      ...(!embeddedInPos ? [{ id: 'log', label: 'Nhật ký Order' }] : []),
      { id: 'oos', label: `Hết món (${kpis.oosCount})` },
    ],
    [spotLabels.mapLabel, hasMenuSlot, embeddedInPos, kpis.oosCount]
  );

  useEffect(() => {
    if (subTab === 'menu' && !hasMenuSlot) setSubTab('map');
    if (subTab === 'log' && embeddedInPos) setSubTab('map');
  }, [subTab, hasMenuSlot, embeddedInPos]);

  return (
    <div
      className={
        embeddedInPos
          ? 'flex-1 min-w-0 min-h-0 flex flex-col bg-white overflow-hidden'
          : 'flex h-full min-h-0 w-full flex-col bg-white overflow-hidden'
      }
    >
      {/* Sticky Toolbar */}
      <header
        className={`flex-shrink-0 border-b border-slate-200 bg-white flex items-center justify-between gap-2 flex-nowrap ${
          embeddedInPos ? 'px-3 py-2' : 'sm:sticky sm:top-0 z-30 px-4 xl:px-5 py-2.5'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
            {subTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                  subTab === t.id
                    ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab !== 'menu' && (
            <div className="relative w-44 xl:w-52 min-w-[140px] shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Tìm ${spotNounLower}, món, khách...`}
                className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {subTab === 'map' && (
            <>
              <FilterDropdown
                label="Khu vực"
                value={zoneFilter}
                onChange={setZoneFilter}
                options={zoneOptions}
                widthClass="w-36"
              />
              <FilterDropdown
                label="Trạng thái"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'ALL', label: `Tất cả ${spotNounLower}` },
                  { value: 'occupied', label: 'Đang phục vụ' },
                  { value: 'buffet', label: 'Buffet Timer' },
                  { value: 'reserved', label: 'Đặt trước / Giữ' },
                  { value: 'empty', label: `${spotLabels.spotNoun} trống` },
                ]}
                widthClass="w-36"
              />
            </>
          )}
        </div>

        {subTab !== 'menu' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const occupied = enrichedTables.filter((t) => t.invoiceId);
                if (occupied.length < 2) {
                  onToast?.(`Cần ít nhất 2 ${spotNounLower} đang mở đơn để gộp.`, 'info');
                  return;
                }
                setMergeTargetId(occupied[0].invoiceId);
                setMergeSelectedIds([]);
                setMergeDrawer(true);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Combine className="w-3.5 h-3.5" />
              <span>Gộp {spotNounLower}</span>
            </button>
            {!embeddedInPos && (
              <button
                type="button"
                onClick={() => setPartyDrawerOpen(true)}
                className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Đặt tiệc nhiều bàn</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* KPI Strip (standalone mode only) */}
      {!embeddedInPos && (
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đang phục vụ</p>
          <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
            {kpis.occupied} / {enrichedTables.length} {spotNounLower}
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Trống / Đặt trước</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">
            {kpis.empty} trống • {kpis.reserved} giữ
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Buffet sắp hết giờ</p>
          <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${kpis.buffetAlert > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {kpis.buffetAlert} {spotNounLower} (&lt; 15p)
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Món tạm hết / Tắt QR</p>
          <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${kpis.oosCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {kpis.oosCount} món
          </p>
        </div>
      </div>
      )}

      {/* Content Area */}
      {subTab === 'menu' && hasMenuSlot ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{renderMenuSlot()}</div>
      ) : (
      <div className="flex-1 min-h-0 overflow-auto">
        {subTab === 'map' && (
          <>
            <MobileListView isEmpty={filteredTables.length === 0} emptyText={`Không tìm thấy ${spotNounLower} phù hợp.`}>
              {filteredTables.map((tbl) => (
                <MobileListRow
                  key={`mob-${tbl.id}`}
                  onClick={() =>
                    embeddedInPos && typeof onSelectTableOrder === 'function'
                      ? handleOpenTable(tbl)
                      : setSelectedTable(tbl)
                  }
                  title={`${tbl.name} • ${tbl.zone}`}
                  rightTop={tbl.subtotal > 0 ? formatVnd(tbl.subtotal) : tbl.status === 'reserved' ? 'Đặt trước' : 'Trống'}
                  subtitle={`${tbl.seats} chỗ${tbl.enteredTimeStr ? ` • Vào ${tbl.enteredTimeStr}` : ''}${tbl.itemCount > 0 ? ` • ${tbl.itemCount} món` : ''}`}
                  rightBottom={
                    tbl.buffetRemainingMins !== null ? (
                      <span className={tbl.buffetRemainingMins <= 15 ? 'text-rose-600 font-semibold' : 'text-amber-700'}>
                        Buffet còn {tbl.buffetRemainingMins}p
                      </span>
                    ) : tbl.party ? (
                      <span>{tbl.party.partyName}</span>
                    ) : null
                  }
                />
              ))}
            </MobileListView>

            <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-4 xl:p-5">
              {filteredTables.map((tbl) => {
                const isOccupied = tbl.status === 'occupied' || tbl.status === 'buffet';
                const isReserved = tbl.status === 'reserved';
                const dotColor = isOccupied
                  ? 'bg-[var(--fdl-primary)]'
                  : isReserved
                  ? 'bg-amber-500'
                  : 'bg-slate-300';
                return (
                  <div
                    key={tbl.id}
                    onClick={() => {
                      if (embeddedInPos && typeof onSelectTableOrder === 'function') {
                        handleOpenTable(tbl);
                      }
                    }}
                    className={`rounded-xl border p-3.5 bg-white flex flex-col justify-between gap-3 transition ${
                      embeddedInPos && typeof onSelectTableOrder === 'function' ? 'cursor-pointer' : ''
                    } ${
                      tbl.isActiveInPos
                        ? 'border-[var(--fdl-primary)] ring-1 ring-[var(--fdl-primary-border)]'
                        : isOccupied
                        ? 'border-slate-300 hover:border-slate-400'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                            <h4 className="text-sm font-bold font-heading text-slate-900 truncate">
                              {tbl.name}
                            </h4>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {tbl.zone} • {tbl.seats} chỗ
                            {tbl.enteredTimeStr ? ` • Vào ${tbl.enteredTimeStr}` : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${
                            isOccupied
                              ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                              : isReserved
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {tbl.status === 'buffet'
                            ? 'Buffet'
                            : isOccupied
                            ? 'Đang ngồi'
                            : isReserved
                            ? 'Đặt trước'
                            : 'Trống'}
                        </span>
                      </div>

                      {tbl.buffetRemainingMins !== null && (
                        <div
                          className={`mt-2 px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center justify-between ${
                            tbl.buffetRemainingMins <= 15
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Buffet Timer
                          </span>
                          <span className="tabular-nums">
                            Còn {tbl.buffetRemainingMins} phút
                          </span>
                        </div>
                      )}

                      {tbl.party && (
                        <div className="mt-2 border-l-2 border-amber-500 pl-2.5 py-0.5 text-[11px] text-slate-700">
                          <p className="font-semibold text-slate-900 truncate">{tbl.party.partyName}</p>
                          <p className="text-slate-500">
                            {tbl.party.guestCount} khách • Cọc {formatVnd(tbl.party.depositAmount)}
                          </p>
                        </div>
                      )}

                      <div className="mt-3 flex items-baseline justify-between border-t border-slate-100 pt-2.5">
                        <span className="text-[11px] text-slate-500">
                          {tbl.itemCount > 0 ? `${tbl.itemCount} món • ${tbl.roundCount || 1} lượt` : 'Chưa gọi món'}
                        </span>
                        <span className="text-sm font-bold font-heading text-slate-900 tabular-nums">
                          {tbl.subtotal > 0 ? formatVnd(tbl.subtotal) : '0 đ'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenTable(tbl);
                        }}
                        className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition whitespace-nowrap"
                      >
                        {isOccupied ? 'Mở đơn POS' : 'Gọi món'}
                      </button>
                      {tbl.party && !isOccupied && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSeatParty(tbl.party);
                          }}
                          className="h-8 px-2.5 rounded-lg border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold whitespace-nowrap"
                        >
                          Chuyển vào
                        </button>
                      )}
                      {isOccupied && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTransferDrawer(tbl);
                              const firstEmpty = enrichedTables.find((x) => x.status === 'empty');
                              setTransferTargetName(firstEmpty?.name || '');
                            }}
                            title={`Chuyển ${spotNounLower}`}
                            className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSplitDrawer(tbl);
                              setSplitMap({});
                            }}
                            title="Tách món"
                            className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
                          >
                            <Split className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQrTableName(tbl.name);
                          setSubTab('qr');
                        }}
                        title={`QR Menu ${spotNounLower} này`}
                        className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {subTab === 'qr' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 h-full min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* Left: Table QR Code + Menu Kiosk */}
            <div className="lg:col-span-8 p-4 xl:p-5 overflow-auto space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src={qrSvgDataUrl}
                    alt={`QR ${qrTableName}`}
                    className="w-20 h-20 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                  />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-900">
                      QR Tự gọi tại bàn: {qrTableName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {shopBrand?.shopName || workspace?.shopName || preset?.defaultShopName || 'Quán'} • Tự ẩn món hết & tắt QR
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <div className="w-40">
                        <SaasSelect
                          value={qrTableName}
                          onChange={setQrTableName}
                          options={tableSlots.map((t) => ({ value: t.name, label: `${t.name} (${t.zone})` }))}
                        />
                      </div>
                      <div className="w-40">
                        <SaasSelect
                          value={qrCategoryFilter}
                          onChange={setQrCategoryFilter}
                          options={qrCategories}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {qrVisibleProducts.map((p) => {
                  const eff = computeEffectiveProductAvailability(p, todayIso);
                  const leftCap = eff.remainingCap;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setModifierProduct(p)}
                      className="text-left p-3 rounded-lg border border-slate-200 bg-white hover:border-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-soft)]/30 transition flex flex-col justify-between gap-2"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900 line-clamp-2">
                          {p.displayName || p.name}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {p.category || 'Món chính'}
                          {leftCap !== null ? ` • Còn ${leftCap} suất` : ''}
                        </p>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">
                          {formatVnd(p.price)}
                        </span>
                        <span className="text-[11px] font-medium text-slate-600 inline-flex items-center gap-0.5">
                          <Plus className="w-3 h-3" /> Chọn
                        </span>
                      </div>
                    </button>
                  );
                })}
                {qrVisibleProducts.length === 0 && (
                  <p className="col-span-full py-8 text-center text-xs text-slate-500">
                    Không còn món khả dụng trên QR Menu.
                  </p>
                )}
              </div>
            </div>

            {/* Right: QR Self-Order Cart */}
            <div className="lg:col-span-4 p-4 xl:p-5 flex flex-col justify-between bg-white gap-3">
              <div className="space-y-3 flex-1 min-h-0 overflow-auto">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
                    Giỏ tự gọi • {qrTableName}
                  </h4>
                  <span className="text-[11px] text-slate-500 tabular-nums">{qrCart.length} dòng</span>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <input
                    type="text"
                    value={qrGuestName}
                    onChange={(e) => setQrGuestName(e.target.value)}
                    placeholder="Tên khách gọi món"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                  />
                  <input
                    type="text"
                    value={qrOrderNote}
                    onChange={(e) => setQrOrderNote(e.target.value)}
                    placeholder="Ghi chú chung gửi Bếp/Bar..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                  />
                </div>

                <div className="divide-y divide-slate-100">
                  {qrCart.map((it, idx) => (
                    <div key={it.cartKey || idx} className="py-2 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{it.name}</p>
                        {it.note && <p className="text-[11px] text-amber-700">{it.note}</p>}
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {it.qty} × {formatVnd(it.price)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setQrCart((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {qrCart.length === 0 && (
                    <p className="py-8 text-center text-xs text-slate-500">
                      Chạm vào món bên trái để mô phỏng khách quét QR đặt món tại bàn.
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Tạm tính QR</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">{formatVnd(qrCartTotal)}</span>
                </div>
                <button
                  type="button"
                  onClick={handleSubmitQrOrder}
                  disabled={qrCart.length === 0}
                  className="w-full h-10 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  Gửi đơn vào Bếp & POS ({qrTableName})
                </button>
              </div>
            </div>
          </div>
        )}

        {subTab === 'log' && (
          <>
            <MobileListView isEmpty={orderLogs.length === 0} emptyText="Chưa có lượt gọi món nào.">
              {orderLogs.map((log) => {
                const handleReprintBar = () => {
                  if (typeof onReprintBarTicket === 'function') {
                    onReprintBarTicket(log.rawTicket);
                  } else if (typeof onPrintKitchenTicket === 'function') {
                    onPrintKitchenTicket(log.rawTicket);
                  }
                  onToast?.(`Đã gửi lệnh in lại phiếu báo Bar ${log.id}.`, 'success');
                };
                const handleReprintStickers = () => {
                  if (typeof onReprintCupStickers === 'function') {
                    onReprintCupStickers(log.rawTicket);
                  } else if (typeof onPrintCupStickers === 'function') {
                    onPrintCupStickers(
                      log.items.map((it, idx) =>
                        buildCupStickerData(it, idx + 1, log.items.length, it.addedAtStr || log.timeStr)
                      )
                    );
                  }
                  onToast?.(`Đã gửi lệnh in lại tem ly lượt ${log.id}.`, 'success');
                };
                return (
                  <MobileListRow
                    key={`mob-${log.id}`}
                    title={`${log.tableName} • Lượt #${log.roundNumber}${
                      log.pagerNumber ? ` • Thẻ #${log.pagerNumber}` : ''
                    }`}
                    rightTop={log.timeStr}
                    subtitle={`${log.cashierName} (${log.sourceLabel}) • ${log.items
                      .map((it) => `${it.qty}x ${it.name}`)
                      .join(', ')}`}
                    footer={
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleReprintStickers}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                        >
                          In lại tem ly
                        </button>
                        <button
                          type="button"
                          onClick={handleReprintBar}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                        >
                          In lại phiếu báo Bar
                        </button>
                      </div>
                    }
                  />
                );
              })}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-32">Mã lượt</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-36">Bàn / Kênh</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-36">Người gọi • Giờ</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Chi tiết món & Ghi chú</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-64 text-right">In lại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {orderLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900 tabular-nums">{log.id}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Lượt #{log.roundNumber}
                        {log.pagerNumber ? ` • Thẻ #${log.pagerNumber}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900">{log.tableName}</p>
                      <p className="text-[11px] text-slate-500">{log.sourceLabel}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="text-slate-800">{log.cashierName}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">{log.timeStr}</p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {log.items.map((it, i) => (
                        <span key={i} className="inline-block mr-2.5">
                          <span className="font-semibold tabular-nums">{it.qty}×</span> {it.name}
                          {it.variantName ? ` (${it.variantName})` : ''}
                          {it.addedAtStr ? (
                            <span className="text-[11px] text-slate-400 ml-1 tabular-nums">
                              [{it.addedAtStr}]
                            </span>
                          ) : null}
                        </span>
                      ))}
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof onReprintCupStickers === 'function') {
                            onReprintCupStickers(log.rawTicket);
                          } else if (typeof onPrintCupStickers === 'function') {
                            onPrintCupStickers(
                              log.items.map((it, idx) =>
                                buildCupStickerData(it, idx + 1, log.items.length, it.addedAtStr || log.timeStr)
                              )
                            );
                          }
                          onToast?.(`Đã in lại tem ly cho lượt ${log.id}.`, 'success');
                        }}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        In lại tem ly
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof onReprintBarTicket === 'function') {
                            onReprintBarTicket(log.rawTicket);
                          } else if (typeof onPrintKitchenTicket === 'function') {
                            onPrintKitchenTicket(log.rawTicket);
                          }
                          onToast?.(`Đã in lại phiếu báo Bar ${log.id}.`, 'success');
                        }}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        In lại phiếu báo Bar
                      </button>
                    </td>
                  </tr>
                ))}
                {orderLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-500">
                      Chưa có nhật ký gọi món nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </>
        )}

        {subTab === 'oos' && (
          <>
            <MobileListView isEmpty={sellableProducts.length === 0} emptyText="Chưa có món nào.">
              {sellableProducts.map((p) => {
                const eff = computeEffectiveProductAvailability(p, todayIso);
                return (
                  <MobileListRow
                    key={`mob-oos-${p.id}`}
                    title={p.displayName || p.name}
                    rightTop={formatVnd(p.price)}
                    subtitle={`${p.category || 'Món'} • ${
                      eff.dailyCap > 0 ? `Đã bán ${eff.dailySoldCount}/${eff.dailyCap}` : 'Không giới hạn ngày'
                    }`}
                    footer={
                      <div className="w-full flex items-center gap-2">
                        <div className="flex-1">
                          <SaasSelect
                            value={eff.availabilityStatus}
                            onChange={(v) => handleChangeProductAvailability(p, v)}
                            options={[
                              { value: 'available', label: 'Đang bán' },
                              { value: 'out_of_stock', label: 'Hết món' },
                              { value: 'off_online', label: 'Tắt QR/Online' },
                            ]}
                          />
                        </div>
                      </div>
                    }
                  />
                );
              })}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Tên món</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-36">Trạm chế biến</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-44">Trạng thái 3 mức</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-44 text-right">Giới hạn SL/ngày</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sellableProducts
                  .filter((p) => !query.trim() || String(p.displayName || p.name || '').toLowerCase().includes(query.trim().toLowerCase()))
                  .map((p) => {
                    const eff = computeEffectiveProductAvailability(p, todayIso);
                    const stId = resolveDetailedKitchenStation(p);
                    const stMeta = KITCHEN_STATIONS_4.find((s) => s.id === stId);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-slate-900">{p.displayName || p.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {p.category || 'Khác'} • {formatVnd(p.price)}
                            {eff.dailyCap > 0 ? ` • Đã bán ${eff.dailySoldCount}/${eff.dailyCap}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{stMeta?.label || 'Quầy Bar'}</td>
                        <td className="px-4 py-2.5">
                          <SaasSelect
                            value={eff.availabilityStatus}
                            onChange={(v) => handleChangeProductAvailability(p, v)}
                            options={[
                              { value: 'available', label: 'Đang bán' },
                              { value: 'out_of_stock', label: 'Hết món (Khóa POS + QR)' },
                              { value: 'off_online', label: 'Tắt QR/Online' },
                            ]}
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <input
                            type="number"
                            min="0"
                            defaultValue={Number(p.dailyCap) || 0}
                            onBlur={(e) => handleUpdateDailyCap(p, e.target.value)}
                            className="w-24 h-8 px-2 rounded-lg border border-slate-200 bg-white text-right text-base lg:text-xs tabular-nums"
                          />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </>
        )}
      </div>
      )}

      {/* Selected Table Detail Drawer */}
      <SideDrawer
        open={Boolean(selectedTable)}
        onClose={() => setSelectedTable(null)}
        title={selectedTable?.name || 'Chi tiết bàn'}
        subtitle={`${selectedTable?.zone || ''} • ${selectedTable?.seats || 4} chỗ`}
        footer={
          selectedTable && (
            <div className="w-full flex items-center justify-between gap-2 flex-wrap">
              {selectedTable.party && (
                <button
                  type="button"
                  onClick={() => setConfirmReleaseParty(selectedTable.party)}
                  className="h-9 px-3 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                >
                  Hủy đặt tiệc
                </button>
              )}
              <div className="flex items-center gap-2 ml-auto flex-wrap">
                {selectedTable.cartItems.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setTransferDrawer(selectedTable);
                        const firstEmpty = enrichedTables.find((x) => x.status === 'empty');
                        setTransferTargetName(firstEmpty?.name || '');
                      }}
                      className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      Chuyển bàn
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSplitDrawer(selectedTable);
                        setSplitMap({});
                      }}
                      className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      Tách món
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setQrTableName(selectedTable.name);
                    setSelectedTable(null);
                    setSubTab('qr');
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  QR Menu bàn
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTable(selectedTable)}
                  className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
                >
                  Mở trên POS
                </button>
              </div>
            </div>
          )
        }
      >
        {selectedTable && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-600">Tạm tính hiện tại</span>
                {selectedTable.enteredTimeStr && (
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Giờ vào bàn: {selectedTable.enteredTimeStr}
                  </p>
                )}
              </div>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {formatVnd(selectedTable.subtotal)}
              </span>
            </div>
            {selectedTable.cartItems.length > 0 ? (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {selectedTable.cartItems.map((it, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{it.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        SL {it.qty} × {formatVnd(it.price)}
                        {it.addedAtStr ? ` • Giờ gọi ${it.addedAtStr}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatVnd((Number(it.price) || 0) * (Number(it.qty) || 1))}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center border-t border-slate-100">
                Bàn chưa có món nào.
              </p>
            )}
          </div>
        )}
      </SideDrawer>

      {/* Transfer Table Drawer */}
      <SideDrawer
        open={Boolean(transferDrawer)}
        onClose={() => setTransferDrawer(null)}
        title={`Chuyển bàn: ${transferDrawer?.name || ''}`}
        subtitle="Chuyển toàn bộ món & giờ vào sang bàn mới"
        footer={
          <>
            <button
              type="button"
              onClick={() => setTransferDrawer(null)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmTransfer}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              Xác nhận chuyển
            </button>
          </>
        }
      >
        <div className="space-y-2">
          <label className="text-[11px] font-semibold text-slate-700 block">Chọn bàn đích</label>
          <SaasSelect
            size="md"
            value={transferTargetName}
            onChange={setTransferTargetName}
            options={enrichedTables
              .filter((t) => t.name !== transferDrawer?.name)
              .map((t) => ({
                value: t.name,
                label: `${t.name} (${t.status === 'empty' ? 'Trống' : 'Đang ngồi'})`,
              }))}
          />
        </div>
      </SideDrawer>

      {/* Merge Tables Drawer */}
      <SideDrawer
        open={mergeDrawer}
        onClose={() => setMergeDrawer(false)}
        title="Gộp nhiều bàn"
        subtitle="Gộp toàn bộ món, tiền cọc và ghi chú vào 1 bàn đích"
        footer={
          <>
            <button
              type="button"
              onClick={() => setMergeDrawer(false)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmMerge}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              Xác nhận gộp bàn
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Bàn đích giữ lại</label>
            <SaasSelect
              size="md"
              value={mergeTargetId}
              onChange={setMergeTargetId}
              options={enrichedTables
                .filter((t) => t.invoiceId)
                .map((t) => ({ value: t.invoiceId, label: `${t.name} (${formatVnd(t.subtotal)})` }))}
            />
          </div>
          <div className="border-t border-slate-100 pt-3 space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-700 block">Chọn các bàn cần gộp vào</label>
            {enrichedTables
              .filter((t) => t.invoiceId && t.invoiceId !== mergeTargetId)
              .map((t) => {
                const checked = mergeSelectedIds.includes(t.invoiceId);
                return (
                  <label
                    key={t.invoiceId}
                    className="flex items-center justify-between py-2 border-b border-slate-100 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setMergeSelectedIds((prev) =>
                            e.target.checked
                              ? [...prev, t.invoiceId]
                              : prev.filter((id) => id !== t.invoiceId)
                          )
                        }
                        className="accent-[var(--fdl-primary)]"
                      />
                      {t.name}
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-slate-700">
                      {formatVnd(t.subtotal)}
                    </span>
                  </label>
                );
              })}
          </div>
        </div>
      </SideDrawer>

      {/* Split Items Drawer */}
      <SideDrawer
        open={Boolean(splitDrawer)}
        onClose={() => setSplitDrawer(null)}
        title={`Tách món từ ${splitDrawer?.name || ''}`}
        subtitle="Chọn số lượng món chuyển sang hóa đơn mới để thanh toán riêng"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSplitDrawer(null)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmSplit}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              Tách sang đơn mới
            </button>
          </>
        }
      >
        <div className="divide-y divide-slate-100">
          {(splitDrawer?.cartItems || []).map((it) => {
            const key = String(it.cartKey || it.id || '');
            const maxQ = Math.max(1, Number(it.qty) || 1);
            const curSplit = Math.max(0, Math.min(maxQ, Number(splitMap[key]) || 0));
            return (
              <div key={key} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{it.name}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">Đang có: {maxQ}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSplitMap((p) => ({ ...p, [key]: Math.max(0, curSplit - 1) }))}
                    className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-bold tabular-nums">{curSplit}</span>
                  <button
                    type="button"
                    onClick={() => setSplitMap((p) => ({ ...p, [key]: Math.min(maxQ, curSplit + 1) }))}
                    className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </SideDrawer>

      {/* Multi-Table Party Hold Drawer */}
      <SideDrawer
        open={partyDrawerOpen}
        onClose={() => setPartyDrawerOpen(false)}
        title="Đặt tiệc nhiều bàn"
        subtitle="Giữ nhiều bàn liền kề cùng lúc cho tiệc liên hoan, sinh nhật"
        onSubmit={handleSavePartyHold}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPartyDrawerOpen(false)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              Khóa bàn đặt tiệc
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tên tiệc / Khách đặt *</label>
            <input
              type="text"
              value={partyForm.partyName}
              onChange={(e) => setPartyForm((p) => ({ ...p, partyName: e.target.value }))}
              placeholder="VD: Tiệc Sinh nhật Anh Minh"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Số điện thoại</label>
              <input
                type="tel"
                value={partyForm.customerPhone}
                onChange={(e) => setPartyForm((p) => ({ ...p, customerPhone: e.target.value }))}
                placeholder="0909..."
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Số khách dự kiến</label>
              <input
                type="number"
                min="2"
                value={partyForm.guestCount}
                onChange={(e) => setPartyForm((p) => ({ ...p, guestCount: Number(e.target.value) || 2 }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tiền cọc giữ bàn (đ)</label>
              <input
                type="number"
                min="0"
                step="50000"
                value={partyForm.depositAmount}
                onChange={(e) => setPartyForm((p) => ({ ...p, depositAmount: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Thời lượng Buffet (phút)</label>
              <input
                type="number"
                min="0"
                step="30"
                value={partyForm.buffetMinutes}
                onChange={(e) => setPartyForm((p) => ({ ...p, buffetMinutes: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="border-t border-slate-100 pt-3">
            <label className="text-[11px] font-semibold text-slate-700 block mb-1.5">
              Chọn các bàn khóa cùng lúc *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {tableSlots.map((t) => {
                const selected = partyForm.tableNames.includes(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setPartyForm((p) => ({
                        ...p,
                        tableNames: selected
                          ? p.tableNames.filter((n) => n !== t.name)
                          : [...p.tableNames, t.name],
                      }))
                    }
                    className={`h-8 px-2 rounded-md border text-xs font-medium text-left truncate ${
                      selected
                        ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Ghi chú set menu</label>
            <input
              type="text"
              value={partyForm.note}
              onChange={(e) => setPartyForm((p) => ({ ...p, note: e.target.value }))}
              placeholder="VD: Set lẩu thái 3 nồi + 2 tháp bia"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* F&B Modifier Drawer for QR Self-Order */}
      <FnbModifierDrawer
        open={Boolean(modifierProduct)}
        onClose={() => setModifierProduct(null)}
        product={modifierProduct}
        tableName={qrTableName}
        onConfirm={(configuredItem) => {
          const stamped = {
            ...configuredItem,
            addedAtStr: configuredItem.addedAtStr || formatHmFromMs(Date.now()),
          };
          setQrCart((prev) => [...prev, stamped]);
          onToast?.(`Đã thêm ${stamped.baseName} vào giỏ QR ${qrTableName}.`, 'success');
        }}
      />

      {/* Confirm Release Party */}
      <ConfirmDialog
        open={Boolean(confirmReleaseParty)}
        title="Hủy giữ bàn tiệc?"
        description={`Xác nhận hủy giữ bàn cho tiệc "${confirmReleaseParty?.partyName || ''}". Các bàn sẽ chuyển về trạng thái Trống.`}
        confirmLabel="Xác nhận hủy"
        tone="danger"
        onConfirm={handleReleaseParty}
        onClose={() => setConfirmReleaseParty(null)}
      />
    </div>
  );
}
